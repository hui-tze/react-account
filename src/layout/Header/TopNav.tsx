import React from 'react';
import {connect, ConnectedProps} from 'react-redux';
import {AlignLeft} from 'react-feather';
import {Button, Container, Nav, Navbar} from 'react-bootstrap';

import {toggleCollapsedNav} from '@/redux/action/Theme';
import {NotificationBell} from './NotificationBell';
import {CompanySwitcher} from './CompanySwitcher';
import {UserMenu} from './UserMenu';
import {GlobalSearch} from './GlobalSearch';
import {LockButton} from './LockButton';

interface RootState {
    theme: {
        navCollapsed: boolean;
    };
}

const mapStateToProps = (state: RootState) => ({
    navCollapsed: state.theme.navCollapsed,
});

const connector = connect(mapStateToProps, {
    toggleCollapsedNav,
});

type Props = ConnectedProps<typeof connector>;

const TopNav: React.FC<Props> = ({
    navCollapsed,
    toggleCollapsedNav,
}) => {
    return (
        <Navbar
            expand="xl"
            className="hk-navbar navbar-light fixed-top"
        >
            <Container fluid>
                {/* Start Nav */}
                <div className="nav-start-wrap">
                    <Button
                        variant="flush-dark"
                        onClick={() =>
                            toggleCollapsedNav(!navCollapsed)
                        }
                        className="btn-icon btn-rounded flush-soft-hover navbar-toggle d-xl-none"
                    >
                        <span className="icon">
                            <span className="feather-icon">
                                <AlignLeft />
                            </span>
                        </span>
                    </Button>

                    {/* Search: documents, lines, memos, customers, items… */}
                    <GlobalSearch />
                </div>

                {/* /Start Nav */}

                {/* End Nav */}
                <div className="nav-end-wrap">
                    <CompanySwitcher />
                    <Nav className="navbar-nav flex-row">
                        {/* Notifications: the bell (refreshes every minute) */}
                        <Nav.Item>
                            <NotificationBell />
                        </Nav.Item>

                        {/* Lock screen: same lock as the 15-minute idle timeout */}
                        <Nav.Item>
                            <LockButton />
                        </Nav.Item>

                        {/* User */}
                        <Nav.Item>
                            <UserMenu />
                        </Nav.Item>
                    </Nav>
                </div>

                {/* /End Nav */}
            </Container>
        </Navbar>
    );
};

export default connector(TopNav);